// EIP-7702 + Pimlico: ví (cùng địa chỉ) gửi UserOperation, paymaster trả gas.
import { createPublicClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { entryPoint08Address } from "viem/account-abstraction";
import { createSmartAccountClient } from "permissionless";
import { to7702SimpleSmartAccount } from "permissionless/accounts";
import { createPimlicoClient } from "permissionless/clients/pimlico";

export async function sponsoredSender(key: Hex, rpc: string) {
  const url = `${location.origin}/api/pimlico`;   // the server adds the API key (api/pimlico.js)
  const owner = privateKeyToAccount(key);
  const client = createPublicClient({ chain: sepolia, transport: http(rpc) });
  const entryPoint = { address: entryPoint08Address, version: "0.8" } as const;
  const pimlico = createPimlicoClient({ transport: http(url), entryPoint });
  const account = await to7702SimpleSmartAccount({ client, owner, entryPoint });
  const smart = createSmartAccountClient({
    account, client, chain: sepolia, bundlerTransport: http(url), paymaster: pimlico,
    userOperation: { estimateFeesPerGas: async () => (await pimlico.getUserOperationGasPrice()).fast },
  });
  return async (calls: { to: Hex; data: Hex }[]) => {
    const authorization = (await account.isDeployed()) ? undefined : await owner.signAuthorization({
      address: account.authorization.address, chainId: sepolia.id,
      nonce: await client.getTransactionCount({ address: owner.address }),
    });
    const hash = await smart.sendUserOperation({ calls, authorization });
    const op = await smart.waitForUserOperationReceipt({ hash, timeout: 180_000 });
    if (!op.success) throw new Error(op.reason || "Contract từ chối giao dịch");
    return { ...op.receipt, logs: op.logs };   // only the logs of OUR operation (a bundle may hold other people's)
  };
}
