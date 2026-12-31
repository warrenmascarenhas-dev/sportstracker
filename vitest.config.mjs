import { fileURLToPath } from "node:url";
export default {
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { env: { DATA_DIR: "memory" }, testTimeout: 30000, hookTimeout: 60000 },
};
