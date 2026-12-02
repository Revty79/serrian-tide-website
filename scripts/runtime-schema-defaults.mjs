/** Extract one ordinary SQL string literal, never a SQL expression.
 * JSONB equality is performed by PostgreSQL to retain arbitrary numeric precision.
 * @param {unknown} value
 * @returns {string | null}
 */
export function jsonbDefaultLiteral(value) {
  if (typeof value !== "string") return null;
  const match = /^'((?:[^']|'')*)'$/s.exec(value);
  return match ? match[1].replaceAll("''", "'") : null;
}

/** Normalize operator layout while retaining quoted SQL data and operator identity.
 * @param {string} value
 */
export function normalizeSqlOperatorSpacing(value) {
  return value.split(/('(?:[^']|'')*')/g).map((part, index) => {
    if (index % 2 || /[<>=!~]\s+[<>=!~]/.test(part)) return part;
    return part.replace(/\s*(->>|#>>|->|#>|@>|<@|\|\||>=|<=|<>|!=|=|>|<)\s*/g, "$1").replace(/\s*,\s*/g, ",");
  }).join("");
}

/** pg_get_indexdef(index, column, true) omits an explicit operator class.
 * Append the observed catalog identity only when metadata requires one.
 * @param {string} expression
 * @param {string} expected
 * @param {string | undefined} operatorClass
 */
export function indexExpressionForComparison(expression, expected, operatorClass) {
  return /\s+(?:pg_catalog\.)?[a-z_][a-z0-9_]*_ops$/i.test(expected)
    ? `${expression} ${operatorClass}` : expression;
}
