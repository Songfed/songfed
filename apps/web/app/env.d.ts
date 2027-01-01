declare module "virtual:endpoints" {
  const table: Record<string, [method: string, path: string, body: "json" | "file" | ""]>;

  export default table;
}
