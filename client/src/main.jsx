import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ToastHost from "./components/ToastHost.jsx";
import OfflineSyncProvider from "./components/OfflineSyncProvider.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <OfflineSyncProvider>
        <ToastHost />
        <App />
      </OfflineSyncProvider>
    </BrowserRouter>
  </React.StrictMode>
);

