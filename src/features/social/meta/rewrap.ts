import { decryptToken, encryptToken } from "./crypto";

export interface StoredToken {
  account_id: string;
  token_encrypted: string;
}

export interface RewrapPlan {
  items: { account_id: string; old: string; new: string }[];
  alreadyNew: number;
  failed: string[];
}

/**
 * Para cada token: se abre com a chave atual, cifra de novo com a nova (e confere que abre).
 * Se já abre com a nova, não mexe. Se não abre com nenhuma, entra em "failed".
 */
export function planRewrap(tokens: StoredToken[], currentKey: string, nextKey: string): RewrapPlan {
  const plan: RewrapPlan = { items: [], alreadyNew: 0, failed: [] };
  for (const t of tokens) {
    let plain: string;
    try {
      plain = decryptToken(t.token_encrypted, currentKey);
    } catch {
      try {
        decryptToken(t.token_encrypted, nextKey);
        plan.alreadyNew += 1;
      } catch {
        plan.failed.push(t.account_id);
      }
      continue;
    }
    const sealed = encryptToken(plain, nextKey);
    if (decryptToken(sealed, nextKey) !== plain) {
      plan.failed.push(t.account_id);
      continue;
    }
    plan.items.push({ account_id: t.account_id, old: t.token_encrypted, new: sealed });
  }
  return plan;
}
