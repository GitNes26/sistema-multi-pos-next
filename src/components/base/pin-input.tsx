"use client";

import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { PIN_LENGTH } from "@/lib/station/pin";
import { cn } from "@/lib/utils";

interface PinInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Se llama al llenar la última casilla: el formulario se envía solo. */
  onComplete?: (value: string) => void;
  id?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}

/** PIN corto en casillas (OTP), oculto y con teclado numérico. */
export function PinInput({ value, onChange, onComplete, id, autoFocus, disabled, invalid, className }: PinInputProps) {
  return (
    <InputOTP
      id={id}
      maxLength={PIN_LENGTH}
      value={value}
      inputMode="numeric"
      pattern="^[0-9]*$"
      autoComplete="one-time-code"
      autoFocus={autoFocus}
      disabled={disabled}
      aria-invalid={invalid}
      containerClassName={cn("justify-center", className)}
      onChange={onChange}
      onComplete={onComplete}
    >
      <InputOTPGroup>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <InputOTPSlot key={i} index={i} mask aria-invalid={invalid} className="size-12 text-xl" />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
