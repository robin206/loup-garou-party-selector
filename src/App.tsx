
import React, { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import AudioRouteGuard from "@/components/AudioRouteGuard";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LightControlProvider } from "@/hooks/LightControlContext";
import { AmbianceProvider } from "@/hooks/AmbianceContext";
import Index from "./pages/Index";
import Game from "./pages/Game";
import Rules from "./pages/Rules";
import Config from "./pages/Config";
import Setup from "./pages/Setup";
import Distribution from "./pages/Distribution";
import MusicAdmin from "./pages/MusicAdmin";
import NotFound from "./pages/NotFound";

// Page des joueurs, chargée à part : elle n'a besoin ni des musiques ni des lumières
const Join = lazy(() => import("./pages/Join"));

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false
    }
  }
});

const MasterApp = () => {
  return (
      <ThemeProvider defaultTheme="light" enableSystem={false} storageKey="werewolf-theme">
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <LightControlProvider>
              <AmbianceProvider>
                <AudioRouteGuard />
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/game" element={<Game />} />
                  <Route path="/rules" element={<Rules />} />
                  <Route path="/config" element={<Config />} />
                  <Route path="/setup" element={<Setup />} />
                  <Route path="/distribution" element={<Distribution />} />
                  <Route path="/music-admin" element={<MusicAdmin />} />
                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
                <Toaster />
                <Sonner />
              </AmbianceProvider>
            </LightControlProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>
  );
};

const joinPage = (
  <Suspense fallback={<div className="app-shell" />}>
    <Join />
  </Suspense>
);

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/rejoindre" element={joinPage} />
      <Route path="/rejoindre/:code" element={joinPage} />
      <Route path="*" element={<MasterApp />} />
    </Routes>
  </BrowserRouter>
);

export default App;
