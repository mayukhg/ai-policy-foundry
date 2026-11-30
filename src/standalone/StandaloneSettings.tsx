import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DEFAULT_MODEL, OPENROUTER_KEY, OPENROUTER_MODEL, resetStandaloneData } from "./mockApi";

const read = (k: string) => {
  try {
    return localStorage.getItem(k) || "";
  } catch {
    return "";
  }
};
const write = (k: string, v: string) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
};

/** Floating panel shown only in the standalone HTML build. */
export const StandaloneSettings = () => {
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState(read(OPENROUTER_KEY));
  const [model, setModel] = useState(read(OPENROUTER_MODEL));
  const live = Boolean(read(OPENROUTER_KEY));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground shadow-lg hover:border-primary/60"
          aria-label="Standalone settings"
        >
          <Settings2 className="h-4 w-4 text-primary" />
          Standalone · {live ? "Live LLM" : "Offline demo"}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Standalone mode</DialogTitle>
          <DialogDescription>
            This single HTML file runs the whole app in your browser. The backend API is emulated locally
            with the platform's synthetic data, and your policies, reviews and uploads are saved in this
            browser only.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="or-key">OpenRouter API key (optional)</Label>
            <Input
              id="or-key"
              type="password"
              placeholder="sk-or-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              With a key, policy text is written by a live LLM through openrouter.ai. Without one, the
              deterministic policy template is used, as in the backend's demo mode. The key stays in this browser.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="or-model">Model</Label>
            <Input id="or-model" placeholder={DEFAULT_MODEL} value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                resetStandaloneData();
                window.location.reload();
              }}
            >
              Reset demo data
            </Button>
            <Button
              onClick={() => {
                write(OPENROUTER_KEY, apiKey.trim());
                write(OPENROUTER_MODEL, model.trim());
                setOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
