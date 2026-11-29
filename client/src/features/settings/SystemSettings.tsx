import {
  systemSettingsUpdateSchema,
  type SystemSettingsDto,
} from "@ricportal/shared";
import { useState } from "react";
import { TextField } from "../../components/form/fields";
import { QueryBoundary } from "../../components/QueryBoundary";
import { Banner, Button, Icon, Modal } from "../../components/ui";
import { formatPeso } from "../../lib/format";
import { useZodForm } from "../../lib/use-zod-form";
import { useSystemSettings, useUpdateSystemSettings } from "./hooks";

const NOT_SET = "Not set";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-11 tracking-label text-text-secondary">{label}</dt>
      <dd className="text-13 font-medium tracking-label break-words">
        {value === "" ? NOT_SET : value}
      </dd>
    </div>
  );
}

function EditSettingsDialog({
  settings,
  onClose,
}: {
  settings: SystemSettingsDto;
  onClose: () => void;
}) {
  const update = useUpdateSystemSettings();
  const form = useZodForm(systemSettingsUpdateSchema, { ...settings });
  return (
    <Modal open onClose={onClose} title="Edit System Settings">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((data) => {
          update.mutate(data, {
            onSuccess: onClose,
            onError: (error) => {
              form.applyError(error);
            },
          });
        })}
      >
        <TextField
          form={form}
          name="perChildDailyRate"
          label="Daily rate per child (PHP)"
          hint="0 to 1000. Changes only days that are not locked yet."
          inputMode="decimal"
          required
        />
        <TextField
          form={form}
          name="currentSchoolYear"
          label="Current school year"
          hint="Like 2026-2027. Earlier years become read-only."
          required
        />
        <TextField
          form={form}
          name="approvedByName"
          label="Approved by: name"
        />
        <TextField
          form={form}
          name="approvedByTitle"
          label="Approved by: title"
        />
        <TextField form={form} name="notedByName" label="Noted by: name" />
        <TextField form={form} name="notedByTitle" label="Noted by: title" />
        {form.formError !== null && (
          <Banner tone="danger">{form.formError}</Banner>
        )}
        <Button type="submit" loading={update.isPending}>
          Save settings
        </Button>
      </form>
    </Modal>
  );
}

// J3(b): reached from the Admin Profile, not from the sidebar. The rate and
// the signatories reach the Purchase Request editor and the liquidation forms.
export function SystemSettingsCard() {
  const query = useSystemSettings();
  const [editing, setEditing] = useState(false);
  const settings = query.data;
  return (
    <section
      aria-labelledby="system-settings-title"
      className="min-w-0 rounded-card border border-border-subtle bg-surface p-5 shadow-card"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="system-settings-title"
          className="flex items-center gap-3 text-13 font-bold tracking-label"
        >
          <Icon name="file-text" />
          System Settings
        </h2>
        {settings !== undefined && (
          <Button
            variant="secondary"
            icon="pencil"
            onClick={() => {
              setEditing(true);
            }}
          >
            Edit Settings
          </Button>
        )}
      </div>
      <QueryBoundary query={query} errorTitle="Could not load the settings.">
        {settings !== undefined && (
          <dl className="grid gap-4 rounded-control border border-border-subtle p-4 sm:grid-cols-2">
            <Row
              label="Daily rate per child"
              value={formatPeso(settings.perChildDailyRate)}
            />
            <Row
              label="Current school year"
              value={settings.currentSchoolYear}
            />
            <Row
              label="Approved by"
              value={[settings.approvedByName, settings.approvedByTitle]
                .filter((part) => part !== "")
                .join(", ")}
            />
            <Row
              label="Noted by"
              value={[settings.notedByName, settings.notedByTitle]
                .filter((part) => part !== "")
                .join(", ")}
            />
          </dl>
        )}
      </QueryBoundary>
      {editing && settings !== undefined && (
        <EditSettingsDialog
          settings={settings}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </section>
  );
}
