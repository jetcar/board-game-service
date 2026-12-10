import type { State } from "./model.js";
import type { SceneNode } from "../../sdk/types.js";
import { button, column, row } from "../../sdk/scene.js";

export const tr = (s: Pick<State, "language">, ru: string, en: string): string => s.language === "en" ? en : ru;
export const languageScene = (s: State, node: SceneNode): SceneNode => node.kind === "column" ? { ...node, key: `language:${s.language ?? "ru"}` } : column([node], { key: `language:${s.language ?? "ru"}` });
export const languageSelector = (s: State, host: boolean): SceneNode[] => host ? [row([
  button("Русский", "language", { payload: "ru", disabled: s.language !== "en" }),
  button("English", "language", { payload: "en", disabled: s.language === "en" }),
], { gap: 8 })] : [];
