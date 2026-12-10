/* Small, themed building blocks on top of Radix primitives. All colours come from tokens. */
import { Dialog as RDialog, DropdownMenu, Switch as RSwitch, ToggleGroup, Tooltip as RTooltip } from 'radix-ui';
import {
  type ButtonHTMLAttributes,
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from 'react';

import { useConfig } from '../../state/context.js';
import { cn } from './cn.js';
import { CloseIcon } from './icons.js';

const focusRing =
  'raf:outline-none raf:focus-visible:ring-2 raf:focus-visible:ring-ring raf:focus-visible:ring-offset-1 raf:focus-visible:ring-offset-background';
/** 44px hit area on coarse pointers (touch). */
export const touchTarget = 'raf:coarse:min-h-11 raf:coarse:min-w-11';

// ---------------------------------------------------------------------------
// Tooltip
// ---------------------------------------------------------------------------

export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  const { portalContainer } = useConfig();
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal container={portalContainer}>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="raf:z-50 raf:animate-[raf-fade-in_150ms_ease-out] raf:rounded-md raf:bg-foreground raf:px-2 raf:py-1 raf:text-xs raf:font-medium raf:text-background raf:shadow-pop"
        >
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'raf:bg-primary raf:text-primary-foreground raf:hover:bg-primary/90 raf:shadow-card',
  secondary: 'raf:bg-card raf:text-card-foreground raf:border raf:border-border raf:hover:bg-accent raf:shadow-card',
  ghost: 'raf:text-foreground raf:hover:bg-accent raf:hover:text-accent-foreground',
  danger: 'raf:bg-danger raf:text-primary-foreground raf:hover:bg-danger/90',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: 'sm' | 'md';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps & { ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      type={type}
      className={cn(
        'raf:inline-flex raf:items-center raf:justify-center raf:gap-1.5 raf:rounded-md raf:font-medium raf:whitespace-nowrap raf:transition-colors raf:duration-150 raf:disabled:opacity-50',
        size === 'sm' ? 'raf:h-7 raf:px-2 raf:text-xs' : 'raf:h-8 raf:px-3 raf:text-sm',
        touchTarget,
        focusRing,
        buttonVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only buttons are named by this label and show it as a tooltip. */
  readonly label: string;
  readonly children: ReactNode;
  readonly size?: 'xs' | 'sm' | 'md';
  readonly tooltip?: boolean;
  readonly ref?: React.Ref<HTMLButtonElement>;
}

export function IconButton({
  label,
  children,
  size = 'md',
  className,
  tooltip = true,
  type = 'button',
  ...props
}: IconButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'raf:inline-flex raf:shrink-0 raf:items-center raf:justify-center raf:rounded-md raf:text-muted-foreground raf:transition-colors raf:duration-150 raf:hover:bg-accent raf:hover:text-accent-foreground raf:disabled:opacity-40 raf:disabled:hover:bg-transparent',
        size === 'xs' ? 'raf:size-6' : size === 'sm' ? 'raf:size-7' : 'raf:size-8',
        touchTarget,
        focusRing,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button;
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

export interface MenuItem {
  readonly key: string;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly description?: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly danger?: boolean;
}

export function Menu({
  trigger,
  items,
  align = 'end',
  label,
  tooltip,
}: {
  trigger: ReactNode;
  items: readonly (MenuItem | 'separator')[];
  align?: 'start' | 'center' | 'end';
  label?: string;
  /** Tooltip for icon-only triggers. */
  tooltip?: string;
}) {
  const { portalContainer, classNames } = useConfig();
  const menuTrigger = <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>;
  return (
    <DropdownMenu.Root modal={false}>
      {tooltip ? <Tooltip content={tooltip}>{menuTrigger}</Tooltip> : menuTrigger}
      <DropdownMenu.Portal container={portalContainer}>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          aria-label={label}
          className={cn(
            'raf:z-50 raf:min-w-44 raf:origin-(--radix-dropdown-menu-content-transform-origin) raf:animate-[raf-pop-in_160ms_var(--raf-ease,ease-out)] raf:rounded-lg raf:border raf:border-border raf:bg-popover raf:p-1 raf:text-popover-foreground raf:shadow-pop',
            classNames.dialog,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {items.map((item, i) =>
            item === 'separator' ? (
              <DropdownMenu.Separator key={`sep-${i}`} className="raf:my-1 raf:h-px raf:bg-border" />
            ) : (
              <DropdownMenu.Item
                key={item.key}
                disabled={item.disabled ?? false}
                onSelect={item.onSelect}
                className={cn(
                  'raf:flex raf:cursor-pointer raf:items-start raf:gap-2 raf:rounded-md raf:px-2 raf:py-1.5 raf:text-sm raf:outline-none raf:select-none raf:data-disabled:cursor-not-allowed raf:data-disabled:opacity-45 raf:data-highlighted:bg-accent raf:data-highlighted:text-accent-foreground',
                  touchTarget,
                  item.danger && 'raf:text-danger raf:data-highlighted:text-danger',
                )}
              >
                {item.icon ? <span className="raf:mt-0.5 raf:text-muted-foreground">{item.icon}</span> : null}
                <span className="raf:flex raf:flex-col">
                  <span>{item.label}</span>
                  {item.description ? (
                    <span className="raf:text-xs raf:text-muted-foreground">{item.description}</span>
                  ) : null}
                </span>
              </DropdownMenu.Item>
            ),
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

const controlBase =
  'raf:w-full raf:rounded-md raf:border raf:border-input raf:bg-card raf:px-2.5 raf:text-sm raf:text-foreground raf:shadow-card raf:transition-colors raf:duration-150 raf:outline-none raf:focus-visible:border-ring raf:focus-visible:ring-2 raf:focus-visible:ring-ring/30 raf:aria-invalid:border-danger raf:aria-invalid:focus-visible:ring-danger/25';

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="raf:flex raf:flex-col raf:gap-1.5">
      <label htmlFor={htmlFor} className="raf:text-xs raf:font-medium raf:text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="raf:text-xs raf:text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="raf:text-xs raf:text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Wires `aria-invalid` / `aria-describedby` to a {@link Field}'s hint or error. */
export function describedBy(id: string, error: unknown, hint: unknown): Record<string, string | boolean | undefined> {
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return <input className={cn(controlBase, 'raf:h-8', touchTarget, className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cn(controlBase, 'raf:min-h-40 raf:py-2 raf:font-mono raf:text-xs', className)} {...props} />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(controlBase, 'raf:h-8 raf:pe-7', touchTarget, className)} {...props}>
      {children}
    </select>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  hint,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="raf:flex raf:items-start raf:justify-between raf:gap-3">
      <div className="raf:flex raf:flex-col raf:gap-0.5">
        <label htmlFor={id} className="raf:text-sm raf:font-medium">
          {label}
        </label>
        {hint ? <span className="raf:text-xs raf:text-muted-foreground">{hint}</span> : null}
      </div>
      <RSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className={cn(
          'raf:relative raf:inline-flex raf:h-5 raf:w-9 raf:shrink-0 raf:items-center raf:rounded-full raf:border-2 raf:border-transparent raf:bg-input raf:transition-colors raf:duration-200 raf:data-[state=checked]:bg-primary',
          focusRing,
        )}
      >
        <RSwitch.Thumb className="raf:block raf:size-4 raf:rounded-full raf:bg-card raf:shadow-card raf:transition-transform raf:duration-200 raf:data-[state=checked]:translate-x-4 raf:rtl:data-[state=checked]:-translate-x-4" />
      </RSwitch.Root>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  label,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
}) {
  const { dir } = useConfig();
  return (
    <ToggleGroup.Root
      type="single"
      dir={dir}
      value={value}
      aria-label={label}
      onValueChange={(next) => {
        if (next) onValueChange(next as T);
      }}
      className="raf:inline-flex raf:flex-wrap raf:gap-0.5 raf:rounded-md raf:bg-muted raf:p-0.5"
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'raf:h-7 raf:rounded-sm raf:px-2 raf:text-xs raf:font-medium raf:text-muted-foreground raf:transition-colors raf:duration-150 raf:hover:text-foreground raf:data-[state=on]:bg-card raf:data-[state=on]:text-foreground raf:data-[state=on]:shadow-card',
            touchTarget,
            focusRing,
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

// ---------------------------------------------------------------------------
// Dialog
// ---------------------------------------------------------------------------

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { portalContainer, labels, classNames } = useConfig();
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal container={portalContainer}>
        <RDialog.Overlay className="raf:fixed raf:inset-0 raf:z-40 raf:animate-[raf-fade-in_150ms_ease-out] raf:bg-foreground/25 raf:backdrop-blur-[2px]" />
        <RDialog.Content
          className={cn(
            'raf:fixed raf:top-1/2 raf:left-1/2 raf:z-50 raf:flex raf:max-h-[85vh] raf:w-[min(40rem,calc(100vw-2rem))] raf:-translate-x-1/2 raf:-translate-y-1/2 raf:flex-col raf:gap-4 raf:rounded-xl raf:border raf:border-border raf:bg-popover raf:p-5 raf:text-popover-foreground raf:shadow-pop raf:outline-none',
            classNames.dialog,
          )}
        >
          <div className="raf:flex raf:items-start raf:justify-between raf:gap-4">
            <div className="raf:flex raf:flex-col raf:gap-1">
              <RDialog.Title className="raf:text-base raf:font-semibold">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="raf:text-sm raf:text-muted-foreground">
                  {description}
                </RDialog.Description>
              ) : (
                <RDialog.Description className="raf:sr-only">{title}</RDialog.Description>
              )}
            </div>
            <RDialog.Close asChild>
              <IconButton label={labels.close} size="sm" tooltip={false}>
                <CloseIcon />
              </IconButton>
            </RDialog.Close>
          </div>
          <div className="raf:min-h-0 raf:flex-1 raf:overflow-auto">{children}</div>
          {footer ? <div className="raf:flex raf:justify-end raf:gap-2">{footer}</div> : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: ComponentProps<'span'> & { tone?: 'neutral' | 'warning' | 'danger' | 'success' | 'primary' }) {
  const tones = {
    neutral: 'raf:bg-muted raf:text-muted-foreground',
    warning: 'raf:bg-warning/15 raf:text-warning',
    danger: 'raf:bg-danger/12 raf:text-danger',
    success: 'raf:bg-success/15 raf:text-success',
    primary: 'raf:bg-primary/10 raf:text-primary',
  } as const;
  return (
    <span
      className={cn(
        'raf:inline-flex raf:items-center raf:gap-1 raf:rounded-full raf:px-1.5 raf:py-0.5 raf:text-[11px] raf:leading-none raf:font-medium raf:whitespace-nowrap',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
