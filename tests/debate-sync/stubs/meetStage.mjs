const talking = new Set(); let tk = 0;
export const heat = { v: 0 };
export const startSay = (i) => { if (talking.has(i)) return -1; talking.add(i); return ++tk; };
export const endSay = (i) => { talking.delete(i); };
export const isTalking = (i) => talking.has(i);
export const react = () => {}; export const look = () => {}; export const tileEl = () => null; export const setWarn = () => {}; export const fireGun = () => {}; export const setSpot = () => {};
