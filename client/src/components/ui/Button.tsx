import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'ghost';
  size?: 'md' | 'sm';
  danger?: boolean;
}

export function Button({ variant = 'default', size = 'md', danger, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn('btn', variant !== 'default' && `btn--${variant}`, size === 'sm' && 'btn--small', danger && 'btn--danger', className)}
      {...rest}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon buttons have no visible text. */
  label: string;
  danger?: boolean;
}

export function IconButton({ label, danger, className, type = 'button', ...rest }: IconButtonProps) {
  return <button type={type} aria-label={label} className={cn('icon-btn', danger && 'icon-btn--danger', className)} {...rest} />;
}
