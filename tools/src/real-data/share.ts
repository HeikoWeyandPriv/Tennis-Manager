/** Shares and averages of the real data (issue #204). */

/** `part` of `whole`; both grow while the rows are counted. */
export type Share = { part: number; whole: number };

export const emptyShare = (): Share => ({ part: 0, whole: 0 });

export function count(share: Share, part: number, whole: number): void {
  share.part += part;
  share.whole += whole;
}

export const countIf = (share: Share, isPart: boolean): void => {
  count(share, isPart ? 1 : 0, 1);
};
