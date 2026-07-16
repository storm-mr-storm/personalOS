"use client";

import { FormEvent, ReactNode, useState } from "react";
import { Button } from "@appica/ui-react/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@appica/ui-react/dialog";
import { Input } from "@appica/ui-react/input";
import { Textarea } from "@appica/ui-react/textarea";
import { cn } from "@/lib/utils";

interface CaptureItem {
  id: string;
  type: "Task" | "Note";
  title: string;
  details: string;
}

export function QuickCaptureDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [captureType, setCaptureType] = useState<CaptureItem["type"]>("Task");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [captures, setCaptures] = useState<CaptureItem[]>([]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) return;

    setCaptures((items) => [
      {
        id: crypto.randomUUID(),
        type: captureType,
        title: title.trim(),
        details: details.trim(),
      },
      ...items,
    ]);
    setTitle("");
    setDetails("");
    setCaptureType("Task");
    setOpen(false);
  }

  return (
    <>
      <span onClick={() => setOpen(true)}>{children}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeButton backdrop className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Quick Capture</DialogTitle>
            <DialogDescription>
              Save a local task or note for this prototype session.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <DialogBody className="space-y-5">
              <fieldset>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-normal text-foreground-muted">
                  Capture type
                </legend>
                <div className="grid grid-cols-2 rounded-md border border-border bg-background-muted p-1">
                  {(["Task", "Note"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={cn(
                        "min-h-9 rounded-sm px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        captureType === type
                          ? "bg-background text-foreground-intense shadow-xs"
                          : "text-foreground-muted hover:text-foreground-intense",
                      )}
                      aria-pressed={captureType === type}
                      onClick={() => setCaptureType(type)}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-foreground-strong">
                  Title
                </span>
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.currentTarget.value)}
                  inputSize="md"
                  variant="outline"
                  placeholder="Capture a thought"
                  required
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-foreground-strong">
                  Details
                </span>
                <Textarea
                  value={details}
                  onChange={(event) => setDetails(event.currentTarget.value)}
                  inputSize="md"
                  variant="outline"
                  placeholder="Optional context"
                  rows={4}
                />
              </label>

              {captures.length > 0 ? (
                <p className="text-xs text-foreground-muted" role="status">
                  {captures.length} saved locally
                </p>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save capture
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
