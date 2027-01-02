import { lazy, type ComponentType } from "react";
import Missing from "./components/Missing";

type Load<P> = () => Promise<{ default: ComponentType<P> }>;

const Nothing = () => null;
const twice = <P>(load: Load<P>) => load().catch(load);

export const decor = <P>(load: Load<P>) =>
  lazy(() => twice(load).catch(() => ({ default: Nothing as ComponentType<P> })));

export const late = <P extends { onClose: () => void }>(load: Load<P>) =>
  lazy(() => twice(load).catch(() => ({ default: Missing as ComponentType<P> })));
