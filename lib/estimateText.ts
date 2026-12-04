/** Remove invisible pasted tabs at line ends without changing text or spacing. */
export function cleanEstimateTrailingTabs(value: string): string {
  return value.split(/(\r\n|\r|\n)/).map(line =>
    line.replace(/[ \t]+$/, tail => tail.replace(/\t/g, ""))
  ).join("");
}
