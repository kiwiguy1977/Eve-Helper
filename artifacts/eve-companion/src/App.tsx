import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AppLayout } from "@/components/layout/AppLayout";
import { Login } from "@/pages/Login";
import { Dashboard } from "@/pages/Dashboard";
import { Characters } from "@/pages/Characters";
import { PI } from "@/pages/PI";
import { PIDetail } from "@/pages/PIDetail";
import { Industry } from "@/pages/Industry";
import { Trade } from "@/pages/Trade";
import { Assets } from "@/pages/Assets";
import { Wiki } from "@/pages/Wiki";
import { Planner } from "@/pages/Planner";
import { PlannerDetail } from "@/pages/PlannerDetail";
import { Settings } from "@/pages/Settings";
import { Mining } from "@/pages/Mining";
import { useGetMe } from "@workspace/api-client-react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AuthGate({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useGetMe();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-primary font-mono text-sm animate-pulse tracking-widest">
          INITIALIZING TERMINAL...
        </div>
      </div>
    );
  }

  if (!me?.authenticated) {
    return <Login />;
  }

  return <>{children}</>;
}

function AppRouter() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route>
        <AuthGate>
          <AppLayout>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/characters" component={Characters} />
              <Route path="/pi" component={PI} />
              <Route path="/pi/:planetId" component={PIDetail} />
              <Route path="/industry" component={Industry} />
              <Route path="/trade" component={Trade} />
              <Route path="/assets" component={Assets} />
              <Route path="/wiki" component={Wiki} />
              <Route path="/planner" component={Planner} />
              <Route path="/planner/:id" component={PlannerDetail} />
              <Route path="/settings" component={Settings} />
              <Route path="/mining" component={Mining} />
              <Route component={NotFound} />
            </Switch>
          </AppLayout>
        </AuthGate>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppRouter />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
