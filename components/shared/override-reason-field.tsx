import { Input } from "@/components/ui/input";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { Control, FieldValues, Path } from "react-hook-form";

// Shared "why are you overwriting this" field for Administrator/PM
// Manager/LCP editing data a Senior Manager already entered. Render only
// when `visible` is true (i.e. the actor isn't the natural owner of the
// record and a prior value already exists).
export function OverrideReasonField<T extends FieldValues>({
  control,
  name,
  visible,
}: {
  control: Control<T>;
  name: Path<T>;
  visible: boolean;
}) {
  if (!visible) return null;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Reason for override</FormLabel>
          <FormControl>
            <Input {...field} placeholder="Why are you changing what the Team Leader entered?" />
          </FormControl>
          <FormDescription>Required — this is recorded in the activity log.</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
