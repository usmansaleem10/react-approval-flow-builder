import { parseFlowJson, serializeFlow, toAmountBands } from '@usmansaleem10/approval-flow-core';
import { type ChangeEvent, useId, useMemo, useState } from 'react';

import { useEditor } from '../../state/context.js';
import { CheckIcon, CopyIcon, DownloadIcon } from '../ui/icons.js';
import { Button, Dialog, Textarea } from '../ui/primitives.js';

function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return { copied, copy };
}

function download(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'flow';

function CodeBlock({ text, label }: { text: string; label: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      data-raf-code=""
      className="raf:max-h-[50vh] raf:overflow-auto raf:rounded-lg raf:border raf:border-border raf:bg-muted raf:p-3 raf:font-mono raf:text-xs raf:leading-relaxed raf:whitespace-pre"
    >
      {text}
    </pre>
  );
}

function CopyAndDownload({ text, filename }: { text: string; filename: string }) {
  const { config } = useEditor();
  const { copied, copy } = useCopy(text);
  return (
    <>
      <Button onClick={() => download(filename, text)}>
        <DownloadIcon size={14} />
        {config.labels.download}
      </Button>
      <Button variant="primary" onClick={() => void copy()}>
        {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        {copied ? config.labels.copied : config.labels.copy}
      </Button>
    </>
  );
}

export function ExportJsonDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { flow, config } = useEditor();
  const text = useMemo(() => (open ? serializeFlow(flow) : ''), [open, flow]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={config.labels.exportJson}
      description={config.labels.exportJsonDescription}
      footer={<CopyAndDownload text={text} filename={`${slug(flow.name)}.json`} />}
    >
      <CodeBlock text={text} label={config.labels.exportJson} />
    </Dialog>
  );
}

export function ExportBandsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { flow, config, dispatch } = useEditor();
  const { labels } = config;
  const result = useMemo(() => (open ? toAmountBands(flow) : null), [open, flow]);
  const text = result?.ok ? JSON.stringify(result.value, null, 2) : '';
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={labels.exportBands}
      description={labels.exportBandsDescription}
      footer={result?.ok ? <CopyAndDownload text={text} filename={`${slug(flow.name)}.bands.json`} /> : null}
    >
      {result === null ? null : result.ok ? (
        <div className="raf:flex raf:flex-col raf:gap-3">
          {result.skipped.length > 0 ? (
            <p className="raf:rounded-md raf:bg-warning/12 raf:px-3 raf:py-2 raf:text-xs raf:text-warning">
              {labels.bandsSkipped(result.skipped.length)}
            </p>
          ) : null}
          <CodeBlock text={text} label={labels.exportBands} />
        </div>
      ) : (
        <div
          role="alert"
          data-raf-bands-error={result.error.code}
          className="raf:flex raf:flex-col raf:gap-2 raf:rounded-lg raf:border raf:border-danger/40 raf:bg-danger/8 raf:p-3 raf:text-sm"
        >
          <p className="raf:font-medium raf:text-danger">{labels.bandsUnsupported}</p>
          <p>{result.error.message}</p>
          <p className="raf:font-mono raf:text-xs raf:text-muted-foreground">{result.error.code}</p>
          {result.error.nodeId ? (
            <Button
              size="sm"
              className="raf:self-start"
              onClick={() => {
                dispatch({ type: 'select', id: result.error.nodeId });
                onOpenChange(false);
              }}
            >
              {labels.showInFlow}
            </Button>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { dispatch, config } = useEditor();
  const { labels } = config;
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<readonly string[]>([]);
  const textareaId = useId();
  const errorId = useId();

  const submit = () => {
    const result = parseFlowJson(text);
    if (!result.ok) {
      setErrors(result.errors.slice(0, 8));
      return;
    }
    dispatch({ type: 'replaceFlow', flow: result.flow });
    setText('');
    setErrors([]);
    onOpenChange(false);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setText(await file.text());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setErrors([]);
        onOpenChange(next);
      }}
      title={labels.importJson}
      description={labels.importHint}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>{labels.cancel}</Button>
          <Button variant="primary" disabled={text.trim() === ''} onClick={submit}>
            {labels.import}
          </Button>
        </>
      }
    >
      <div className="raf:flex raf:flex-col raf:gap-3">
        <label htmlFor={textareaId} className="raf:sr-only">
          {labels.importJson}
        </label>
        <Textarea
          id={textareaId}
          value={text}
          spellCheck={false}
          placeholder='{ "id": "…", "name": "…", "documentType": "…", "nodes": [] }'
          aria-invalid={errors.length > 0 ? true : undefined}
          aria-describedby={errors.length > 0 ? errorId : undefined}
          onChange={(e) => setText(e.target.value)}
        />
        <label className="raf:inline-flex raf:items-center raf:gap-2 raf:text-xs raf:text-muted-foreground">
          {labels.importFile}
          <input type="file" accept="application/json,.json" onChange={(e) => void onFile(e)} className="raf:text-xs" />
        </label>
        {errors.length > 0 ? (
          <div
            id={errorId}
            role="alert"
            className="raf:rounded-lg raf:border raf:border-danger/40 raf:bg-danger/8 raf:p-3 raf:text-xs"
          >
            <p className="raf:mb-1 raf:font-medium raf:text-danger">{labels.importInvalid}</p>
            <ul className="raf:flex raf:flex-col raf:gap-0.5 raf:font-mono">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
