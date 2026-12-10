import { Popover } from 'radix-ui';
import { type ReactNode, useState } from 'react';

import { useEditor } from '../state/context.js';
import { itemName } from '../state/describe.js';
import { canRedo, canUndo } from '../state/history.js';
import { ExportBandsDialog, ExportJsonDialog, ImportDialog } from './dialogs/Dialogs.js';
import { cn } from './ui/cn.js';
import {
  AlertIcon,
  CheckIcon,
  DownloadIcon,
  FitIcon,
  LayersIcon,
  RedoIcon,
  UndoIcon,
  UploadIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from './ui/icons.js';
import { Button, IconButton, touchTarget } from './ui/primitives.js';

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 1.5;
export const ZOOM_STEP = 0.1;

export interface ToolbarProps {
  readonly onZoom: (zoom: number) => void;
  readonly onFit: () => void;
  /** Host content rendered at the end of the toolbar (e.g. a preset picker). */
  readonly end?: ReactNode;
}

const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

export function Toolbar({ onZoom, onFit, end }: ToolbarProps) {
  const { flow, state, dispatch, issues, config, zoom } = useEditor();
  const { labels, classNames, portalContainer, registry } = config;
  const [dialog, setDialog] = useState<'json' | 'bands' | 'import' | null>(null);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const percent = Math.round(zoom * 100);
  const setDialogOpen = (name: typeof dialog) => (open: boolean) => setDialog(open ? name : null);

  return (
    <div
      role="toolbar"
      aria-label={labels.toolbar}
      className={cn(
        'raf:flex raf:h-12 raf:shrink-0 raf:items-center raf:gap-1 raf:border-b raf:border-border raf:bg-background raf:px-3',
        classNames.toolbar,
      )}
    >
      <label className="raf:sr-only" htmlFor="raf-flow-name">
        {labels.flowName}
      </label>
      <input
        id="raf-flow-name"
        value={flow.name}
        onChange={(e) => dispatch({ type: 'updateMeta', patch: { name: e.target.value }, field: 'name' })}
        className={cn(
          'raf:h-8 raf:max-w-72 raf:min-w-32 raf:rounded-md raf:border raf:border-transparent raf:px-2 raf:text-sm raf:font-semibold raf:outline-none raf:hover:border-border raf:focus-visible:border-ring raf:focus-visible:ring-2 raf:focus-visible:ring-ring/30',
          touchTarget,
        )}
        style={{ width: `${Math.max(flow.name.length, 10) + 3}ch` }}
      />
      <Divider />
      <IconButton
        label={`${labels.undo} (${mod}Z)`}
        disabled={!canUndo(state.history)}
        onClick={() => dispatch({ type: 'undo' })}
      >
        <UndoIcon />
      </IconButton>
      <IconButton
        label={`${labels.redo} (${mod}Shift+Z)`}
        disabled={!canRedo(state.history)}
        onClick={() => dispatch({ type: 'redo' })}
      >
        <RedoIcon />
      </IconButton>
      <Divider />
      <IconButton label={labels.zoomOut} disabled={zoom <= ZOOM_MIN + 0.001} onClick={() => onZoom(zoom - ZOOM_STEP)}>
        <ZoomOutIcon />
      </IconButton>
      <button
        type="button"
        onClick={() => onZoom(1)}
        aria-label={labels.zoomLevel(percent)}
        className={cn(
          'raf:h-8 raf:w-12 raf:rounded-md raf:text-xs raf:font-medium raf:text-muted-foreground raf:tabular-nums raf:hover:bg-accent',
          touchTarget,
        )}
      >
        {percent}%
      </button>
      <IconButton label={labels.zoomIn} disabled={zoom >= ZOOM_MAX - 0.001} onClick={() => onZoom(zoom + ZOOM_STEP)}>
        <ZoomInIcon />
      </IconButton>
      <IconButton label={labels.fitToScreen} onClick={onFit}>
        <FitIcon />
      </IconButton>
      <Divider />

      <Popover.Root open={issuesOpen} onOpenChange={setIssuesOpen}>
        <Popover.Trigger asChild>
          <Button
            size="md"
            variant="ghost"
            data-raf-validate=""
            className={cn(issues.length > 0 && (errorCount > 0 ? 'raf:text-danger' : 'raf:text-warning'))}
          >
            {issues.length > 0 ? <AlertIcon size={14} /> : <CheckIcon size={14} className="raf:text-success" />}
            {labels.validate}
            <span
              data-raf-issue-count={issues.length}
              className={cn(
                'raf:rounded-full raf:px-1.5 raf:text-[11px] raf:leading-5 raf:font-semibold raf:tabular-nums',
                issues.length === 0
                  ? 'raf:bg-success/15 raf:text-success'
                  : errorCount > 0
                    ? 'raf:bg-danger/12'
                    : 'raf:bg-warning/15',
              )}
            >
              <span className="raf:sr-only">{labels.issues(issues.length)}</span>
              <span aria-hidden="true">{issues.length}</span>
            </span>
          </Button>
        </Popover.Trigger>
        <Popover.Portal container={portalContainer}>
          <Popover.Content
            align="start"
            sideOffset={6}
            className="raf:z-50 raf:flex raf:max-h-[60vh] raf:w-96 raf:animate-[raf-pop-in_160ms_ease-out] raf:flex-col raf:overflow-hidden raf:rounded-xl raf:border raf:border-border raf:bg-popover raf:text-popover-foreground raf:shadow-pop raf:outline-none"
          >
            <div className="raf:border-b raf:border-border raf:px-3 raf:py-2 raf:text-sm raf:font-semibold">
              {labels.issues(issues.length)}
            </div>
            {issues.length === 0 ? (
              <p className="raf:flex raf:items-center raf:gap-2 raf:p-3 raf:text-sm raf:text-success">
                <CheckIcon size={14} />
                {labels.noIssues}
              </p>
            ) : (
              <ul className="raf:overflow-y-auto raf:p-1" aria-label={labels.issues(issues.length)}>
                {issues.map((issue) => (
                  <li key={issue.key}>
                    <button
                      type="button"
                      data-raf-issue={issue.code}
                      onClick={() => {
                        dispatch({ type: 'select', id: issue.targetKind === 'flow' ? null : issue.targetId });
                        setIssuesOpen(false);
                      }}
                      className={cn(
                        'raf:flex raf:w-full raf:items-start raf:gap-2 raf:rounded-md raf:px-2 raf:py-2 raf:text-start raf:text-sm raf:hover:bg-accent',
                        touchTarget,
                      )}
                    >
                      <span
                        className={cn(
                          'raf:mt-0.5',
                          issue.severity === 'error' ? 'raf:text-danger' : 'raf:text-warning',
                        )}
                      >
                        <AlertIcon size={14} />
                      </span>
                      <span className="raf:flex raf:min-w-0 raf:flex-col raf:gap-0.5">
                        <span>{labels.issueMessage(issue)}</span>
                        {issue.targetKind === 'flow' ? null : (
                          <span className="raf:truncate raf:text-xs raf:text-muted-foreground">
                            {itemName(flow, issue.targetId, labels, registry)}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <div className="raf:ms-auto raf:flex raf:items-center raf:gap-1">
        {end}
        <IconButton label={labels.importJson} onClick={() => setDialog('import')}>
          <UploadIcon />
        </IconButton>
        <IconButton label={labels.exportJson} onClick={() => setDialog('json')}>
          <DownloadIcon />
        </IconButton>
        <Button variant="secondary" onClick={() => setDialog('bands')}>
          <LayersIcon size={14} />
          {labels.exportBands}
        </Button>
      </div>

      <ExportJsonDialog open={dialog === 'json'} onOpenChange={setDialogOpen('json')} />
      <ExportBandsDialog open={dialog === 'bands'} onOpenChange={setDialogOpen('bands')} />
      <ImportDialog open={dialog === 'import'} onOpenChange={setDialogOpen('import')} />
    </div>
  );
}

function Divider() {
  return <span aria-hidden="true" className="raf:mx-1 raf:h-5 raf:w-px raf:bg-border" />;
}
