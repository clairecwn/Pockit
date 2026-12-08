// Lets the project typecheck before the data pipeline has produced deals.json; when the file exists its real type is used.
declare module "*/data/deals.json" {
  const value: unknown;
  export default value;
}
