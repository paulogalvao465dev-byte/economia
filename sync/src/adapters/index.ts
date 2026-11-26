import { generic } from "./generic.js";
import { itau } from "./itau.js";
import { nubank } from "./nubank.js";
import type { BankAdapter } from "../types.js";

const registry = new Map<string, BankAdapter>();
export const register = (a: BankAdapter) => registry.set(a.key, a);
[nubank, itau, generic].forEach(register);

/** Adicionar um banco novo = criar um adapter e chamar register(). Sem mudanças na API C#. */
export const getAdapter = (key: string): BankAdapter => registry.get(key) ?? generic;
export const listAdapters = () => [...registry.values()].map(({ key, nome }) => ({ key, nome }));
