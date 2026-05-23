import { Monitor, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { composeClassName } from "@/lib/class-name";
import type { ThemeMode } from "@/lib/theme";

interface ThemeModeSwitchProps {
  mode: ThemeMode;
  onChange: (mode: ThemeMode) => void;
}

const modes: Array<{ mode: ThemeMode; label: string; icon: typeof Monitor }> = [
  { mode: "system", label: "跟随系统", icon: Monitor },
  { mode: "light", label: "明亮", icon: Sun },
  { mode: "dark", label: "暗色", icon: Moon },
];

export function ThemeModeSwitch({ mode, onChange }: ThemeModeSwitchProps) {
  return (
    <div className="inline-flex h-9 items-center rounded-md border bg-background p-1" role="group" aria-label="颜色模式">
      {modes.map((item) => {
        const Icon = item.icon;
        const selected = item.mode === mode;
        return (
          <Button
            key={item.mode}
            size="icon"
            variant="ghost"
            title={item.label}
            aria-pressed={selected}
            className={composeClassName(
              "h-7 w-7 rounded-sm text-muted-foreground hover:text-foreground",
              selected && "bg-muted text-foreground",
            )}
            onClick={() => onChange(item.mode)}
          >
            <Icon className="h-4 w-4" />
          </Button>
        );
      })}
    </div>
  );
}
