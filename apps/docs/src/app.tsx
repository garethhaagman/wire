import { Route, Routes } from "react-router-dom";
import { DocsShell } from "./components/docs-shell.js";
import { ApiOperationPage } from "./routes/api-operation.js";
import { ApiOverviewPage } from "./routes/api-overview.js";
import { ChangelogPage } from "./routes/changelog.js";
import { ChangelogRecordPage, DocPage } from "./routes/doc.js";

export const App = (): React.JSX.Element => (
  <Routes>
    <Route element={<DocsShell />}>
      <Route element={<ApiOverviewPage />} path="/api" />
      <Route element={<ApiOperationPage />} path="/api/:operationId" />
      <Route element={<ChangelogPage />} path="/changelog" />
      <Route element={<ChangelogRecordPage />} path="/plans/*" />
      <Route element={<DocPage />} path="*" />
    </Route>
  </Routes>
);
