import { Navigate, Routes, Route } from "react-router-dom";
import WorkbenchLayout from "./components/layout/WorkbenchLayout";
import StartupSplash from "./components/layout/StartupSplash";
import ChatPanel from "./components/chat/ChatPanel";
import PasswordGate from "./components/chat/PasswordGate";

export default function App() {
  return (
    <>
      <StartupSplash />
      <PasswordGate>
        <WorkbenchLayout>
          <Routes>
            <Route path="/" element={<ChatPanel />} />
            <Route path="/cycling" element={<Navigate to="/outdoor" replace />} />
            <Route path="/travel" element={<Navigate to="/outdoor" replace />} />
          </Routes>
        </WorkbenchLayout>
      </PasswordGate>
    </>
  );
}
