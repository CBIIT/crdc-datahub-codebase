import { ApolloProvider } from "@apollo/client";
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import client from "./client";
import { AnalyticsProvider } from "./components/Contexts/AnalyticsContext";
import { AuthProvider } from "./components/Contexts/AuthContext";
import { DataModelsProvider } from "./components/Contexts/DataModelsContext";
import { FeatureFlagsProvider } from "./components/Contexts/FeatureFlagsContext";
import { NetriasUrlProvider } from "./components/Contexts/NetriasUrlContext";
import env from "./env";

if (env.VITE_DEV_TIER === "dev" || env.VITE_DEV_TIER === "dev2") {
  import("@axe-core/react").then(({ default: axe }) => axe(React, ReactDOM, 1500));
}

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

root.render(
  <React.StrictMode>
    <ApolloProvider client={client}>
      <FeatureFlagsProvider>
        <NetriasUrlProvider>
          <AuthProvider>
            <AnalyticsProvider GA_MEASUREMENT_ID={env.VITE_GA_TRACKING_ID}>
              <DataModelsProvider>
                <App />
              </DataModelsProvider>
            </AnalyticsProvider>
          </AuthProvider>
        </NetriasUrlProvider>
      </FeatureFlagsProvider>
    </ApolloProvider>
  </React.StrictMode>
);
