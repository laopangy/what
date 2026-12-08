import { useParams } from "react-router-dom";
import HomePage from "./HomePage";

/** Single-source dashboard used for drill-down from the merged home. */
export default function SourceHome() {
  const { provider } = useParams();
  return <HomePage initialProvider={provider === "qq" ? "qq" : "netease"} />;
}
