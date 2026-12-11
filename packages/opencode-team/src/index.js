import { readFileSync } from "node:fs";
import { Plugin } from "@opencode/plugin";
import { makeManifestTool } from "./manifest.js";
import { applyProjectConfig, loadProjectConfig } from "./project.js";

const agents = JSON.parse(readFileSync(new URL("./agents.json", import.meta.url), "utf8"));

export default Plugin.define({
  id: "opencode.team",
  async setup(ctx) {
    const project = loadProjectConfig(ctx.location.directory);
    const resolved = applyProjectConfig(agents, project);

    await ctx.agent.transform((editor) => {
      for (const agent of resolved) {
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
