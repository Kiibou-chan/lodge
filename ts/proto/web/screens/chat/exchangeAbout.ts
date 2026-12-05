const ABOUT_MAX = 60;

// What an exchange is about when no thing it settled names an area: the first sentence of the
// framing message, without its mark-up, cut at 60 characters.
export function firstSentence(text: string): string {
  const plain = text
    .replace(/[*_`#>]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  const sentence = /^.*?[.?!](?=\s|$)/u.exec(plain)?.[0] ?? plain;
  return sentence.length > ABOUT_MAX ? `${sentence.slice(0, ABOUT_MAX).trimEnd()}…` : sentence;
}
