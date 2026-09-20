"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  rnrMetricTabFormSchema,
  type RnrMetricTabFormValues,
  rnrMetricParameterFormSchema,
  type RnrMetricParameterFormValues,
  type BulkRnrMetricParameterResult,
} from "@/lib/validation/rnr-metrics";
import {
  createRnrMetricTab,
  updateRnrMetricTab,
  deleteRnrMetricTab,
  createRnrMetricParameter,
  bulkCreateRnrMetricParameters,
  updateRnrMetricParameter,
  deleteRnrMetricParameter,
} from "@/lib/actions/rnr-metrics";
import type { Tables } from "@/lib/types/database.types";

// ---------- Tabs ----------

export function CreateTabDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<RnrMetricTabFormValues>({
    resolver: zodResolver(rnrMetricTabFormSchema),
    defaultValues: { label: "" },
  });

  async function onSubmit(values: RnrMetricTabFormValues) {
    try {
      await createRnrMetricTab(values);
      toast.success("Tab added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add tab");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add tab</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add tab</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="label"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Label</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Entity, iGV, Expansions" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add tab"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditTabDialog({ tab }: { tab: Tables<"rnr_metric_tabs"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<RnrMetricTabFormValues>({
    resolver: zodResolver(rnrMetricTabFormSchema),
    defaultValues: { label: tab.label },
  });

  async function onSubmit(values: RnrMetricTabFormValues) {
    try {
      await updateRnrMetricTab(tab.id, values);
      toast.success("Tab updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update tab");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit tab</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="label"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Label</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteTabButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete the "${label}" tab? This also deletes every parameter under it.`)) return;
    setIsPending(true);
    try {
      await deleteRnrMetricTab(id);
      toast.success("Tab deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete tab");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
      Delete
    </Button>
  );
}

// ---------- Parameters ----------

function BandsEditor({ form }: { form: ReturnType<typeof useForm<RnrMetricParameterFormValues>> }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "bands" });

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">Scale / Criteria bands</label>
      <div className="space-y-2">
        {fields.map((field, index) => (
          <div key={field.id} className="flex items-start gap-2">
            <Input
              type="number"
              placeholder="Points"
              className="w-24"
              {...form.register(`bands.${index}.points`, { valueAsNumber: true })}
            />
            <Input
              placeholder="Criteria, e.g. Every APD"
              className="flex-1"
              {...form.register(`bands.${index}.label`)}
            />
            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
              <X className="size-4" />
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => append({ points: 0, label: "" })}>
        Add band
      </Button>
      {form.formState.errors.bands && !Array.isArray(form.formState.errors.bands) && (
        <p className="text-destructive text-sm">{form.formState.errors.bands.message as string}</p>
      )}
    </div>
  );
}

function ParameterFields({
  form,
  tabs,
}: {
  form: ReturnType<typeof useForm<RnrMetricParameterFormValues>>;
  tabs: { id: string; label: string }[];
}) {
  return (
    <>
      <FormItem>
        <FormLabel>Tab</FormLabel>
        <Select
          value={form.watch("tab_id") || ""}
          onValueChange={(v) => v && form.setValue("tab_id", v, { shouldValidate: true })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select tab">
              {(v: string | null) => tabs.find((t) => t.id === v)?.label ?? "Select tab"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {tabs.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormItem>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Parameter name</FormLabel>
            <FormControl>
              <Input placeholder="e.g. APDs" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <BandsEditor form={form} />
      <FormField
        control={form.control}
        name="max_points"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Max points</FormLabel>
            <FormControl>
              <Input
                type="number"
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.valueAsNumber)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="source_note"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Source (optional)</FormLabel>
            <FormControl>
              <Textarea placeholder="e.g. Data can be verified from Expa" rows={2} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function CreateParameterDialog({
  tabId,
  tabs,
}: {
  tabId: string;
  tabs: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<RnrMetricParameterFormValues>({
    resolver: zodResolver(rnrMetricParameterFormSchema),
    defaultValues: { tab_id: tabId, name: "", bands: [{ points: 0, label: "" }], max_points: 0, source_note: "" },
  });

  async function onSubmit(values: RnrMetricParameterFormValues) {
    try {
      await createRnrMetricParameter(values);
      toast.success("Parameter added");
      setOpen(false);
      form.reset({ tab_id: tabId, name: "", bands: [{ points: 0, label: "" }], max_points: 0, source_note: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add parameter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add parameter</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add parameter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <ParameterFields form={form} tabs={tabs} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add parameter"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const BULK_PLACEHOLDER = `APDs | 80 | 80:Every APD | Data can be verified from Expa
REs | 120 | 120:Every RE | Data can be verified from Expa
Operational Revenue BvA | 120 | 30:60%-74%; 50:75%-84%; 100:85%-94%; 120:95%-110% | Operations BvA involves both Exchanges & BD revenue`;

export function BulkAddParametersDialog({ tabId }: { tabId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [results, setResults] = useState<BulkRnrMetricParameterResult[] | null>(null);
  const router = useRouter();

  function reset() {
    setText("");
    setResults(null);
  }

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const outcome = await bulkCreateRnrMetricParameters(tabId, text);
      setResults(outcome);
      const succeeded = outcome.filter((r) => r.status === "success").length;
      toast.success(`${succeeded} of ${outcome.length} parameter${outcome.length === 1 ? "" : "s"} added`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to bulk add parameters");
    } finally {
      setIsSubmitting(false);
    }
  }

  const lineCount = text.split("\n").filter((l) => l.trim()).length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Bulk add</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Bulk add parameters</DialogTitle>
        </DialogHeader>

        {!results ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              One parameter per line: <code>Name | Max Points | Bands | Source (optional)</code>. Bands
              are <code>points:label</code> pairs separated by <code>;</code> — e.g.{" "}
              <code>30:60%-74%; 50:75%-84%</code>.
            </p>
            <Textarea
              rows={8}
              placeholder={BULK_PLACEHOLDER}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              {results.filter((r) => r.status === "success").length} succeeded ·{" "}
              {results.filter((r) => r.status === "error").length} failed
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.row}>
                    <TableCell>{r.row}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "success" ? "success" : "destructive"}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">{r.error_message ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          {!results ? (
            <Button onClick={handleSubmit} disabled={isSubmitting || lineCount === 0}>
              {isSubmitting ? "Adding..." : `Add ${lineCount || ""} parameter${lineCount === 1 ? "" : "s"}`}
            </Button>
          ) : (
            <Button onClick={() => setOpen(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditParameterDialog({
  parameter,
  tabs,
}: {
  parameter: Tables<"rnr_metric_parameters">;
  tabs: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<RnrMetricParameterFormValues>({
    resolver: zodResolver(rnrMetricParameterFormSchema),
    defaultValues: {
      tab_id: parameter.tab_id,
      name: parameter.name,
      bands: ((parameter.bands as { points: number; label: string }[] | null) ?? []).length
        ? (parameter.bands as { points: number; label: string }[])
        : [{ points: 0, label: "" }],
      max_points: parameter.max_points,
      source_note: parameter.source_note ?? "",
    },
  });

  async function onSubmit(values: RnrMetricParameterFormValues) {
    try {
      await updateRnrMetricParameter(parameter.id, values);
      toast.success("Parameter updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update parameter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit parameter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <ParameterFields form={form} tabs={tabs} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteParameterButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${name}"?`)) return;
    setIsPending(true);
    try {
      await deleteRnrMetricParameter(id);
      toast.success("Parameter deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete parameter");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
      Delete
    </Button>
  );
}
