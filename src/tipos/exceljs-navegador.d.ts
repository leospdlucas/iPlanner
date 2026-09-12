/**
 * O pacote exceljs traz uma build pronta para o navegador. A entrada padrão
 * assume Node (fs, streams) e quebraria no bundle do cliente, então importamos
 * a build dist — que não tem tipos próprios, mas é a mesma API.
 */
declare module "exceljs/dist/exceljs.min.js" {
  const ExcelJS: typeof import("exceljs");
  export default ExcelJS;
}
