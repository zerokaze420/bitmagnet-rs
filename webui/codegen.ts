import path from "node:path";
import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: path.resolve(__dirname, "../graphql/schema/**/*.graphqls"),
  documents: path.resolve(
    __dirname,
    "../graphql/{fragments,mutations,queries}/*.graphql",
  ),
  generates: {
    "./src/lib/graphql/generated/index.ts": {
      plugins: [
        "typescript",
        "typescript-operations",
        "typed-document-node",
        {
          add: {
            content: "// THIS FILE IS GENERATED, DO NOT EDIT!\n",
          },
        },
      ],
      config: {
        enumsAsTypes: true,
        skipTypename: false,
        strictScalars: true,
        documentMode: "documentNode",
        scalars: {
          Date: "string",
          DateTime: "string",
          Duration: "string",
          Hash20: "string",
          Void: "void",
          Year: "number",
        },
      },
    },
  },
};

export default config;
