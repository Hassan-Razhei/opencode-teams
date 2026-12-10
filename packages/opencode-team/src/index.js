import { readFileSync } from "node:fs";
import { Plugin } from "@opencode/plugin";
import { makeManifestTool } from "./manifest.js";

const agents = JSON.parse(readFileSync(new URL("./agents.json", import.meta.url), "utf8"));

export default Plugin.define({
  id: "opencode.team",
  async setup(ctx) {
    await ctx.agent.transform((editor) => {
      for (const agent of agents) {
        editor.update(agent.id, (draft) => {
          draft.description = agent.description;
          draft.mode = agent.mode;
          draft.system = agent.system;
          draft.permissions = agent.permissions;
          if (agent.steps) draft.steps = agent.steps;
          if (agent.model) draft.model = agent.model;
        });
      }
    });

    await ctx.tool.transform((editor) => {
      editor.add(makeManifestTool(ctx.location.directory));
    });
  },
});
