import { Navigate, Route, Routes } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { InviteGate } from "@/components/layout/InviteGate";
import { ChatPage } from "@/pages/ChatPage";
import { ImportPage } from "@/pages/ImportPage";
import { ItemDetailPage } from "@/pages/ItemDetailPage";
import { MergePage } from "@/pages/MergePage";
import { TopicsPage } from "@/pages/TopicsPage";
import { TrialPage } from "@/pages/TrialPage";

export default function App() {
  return (
    <InviteGate>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/import" replace />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="items/:itemId" element={<ItemDetailPage />} />
          <Route path="items/:itemId/chat" element={<ChatPage />} />
          <Route path="merge" element={<MergePage />} />
          <Route path="trial" element={<TrialPage />} />
        </Route>
      </Routes>
    </InviteGate>
  );
}
