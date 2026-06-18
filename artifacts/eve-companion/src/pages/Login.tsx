import React from "react";
import { useGetMe } from "@workspace/api-client-react";
import { ShieldAlert } from "lucide-react";

export function Login() {
  const { data: me } = useGetMe();

  const handleLogin = () => {
    const target = window.top ?? window;
    target.location.href = window.location.origin + "/api/auth/eve/login";
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative background grid/gradient */}
      <div className="absolute inset-0 z-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-20" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/20 rounded-full blur-[120px] pointer-events-none z-0" />

      <div className="z-10 w-full max-w-md bg-card/80 backdrop-blur-xl border border-border rounded-xl p-8 shadow-2xl relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-50" />
        
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4 border border-primary/20">
            <ShieldAlert className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-widest text-foreground text-center">EVE COMPANION</h1>
          <p className="text-muted-foreground text-sm mt-2 text-center tracking-wide uppercase">Operations Dashboard Terminal</p>
        </div>

        <div className="space-y-6">
          <div className="p-4 bg-secondary/50 rounded-lg border border-border text-sm text-muted-foreground font-mono">
            <div className="flex justify-between border-b border-border pb-2 mb-2">
              <span>SYSTEM STATUS</span>
              <span className="text-green-500">ONLINE</span>
            </div>
            <div className="flex justify-between border-b border-border pb-2 mb-2">
              <span>SECURITY</span>
              <span className="text-green-500">SECURE</span>
            </div>
            <div className="flex justify-between">
              <span>CONNECTION</span>
              <span className="text-primary animate-pulse">AWAITING AUTH</span>
            </div>
          </div>

          <button
            onClick={handleLogin}
            className="w-full relative group overflow-hidden bg-primary/10 hover:bg-primary/20 text-primary hover:text-primary-foreground border border-primary/50 hover:border-primary transition-all duration-300 rounded-md py-4 font-mono tracking-wider font-bold"
          >
            <div className="absolute inset-0 w-full h-full bg-primary/20 group-hover:bg-primary transition-all duration-300 transform -translate-x-full group-hover:translate-x-0 ease-out z-0" />
            <span className="relative z-10 flex items-center justify-center gap-2">
              AUTHENTICATE WITH EVE SSO
            </span>
          </button>
          
          <p className="text-xs text-center text-muted-foreground mt-4">
            Secure login via CCP Games SSO. We do not store your credentials.
          </p>
        </div>
      </div>
    </div>
  );
}
