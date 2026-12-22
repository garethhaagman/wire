import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  useIcon,
} from "@wire/ui";
import { useState } from "react";
import type { FormField, RecordOption } from "@/lib/record-options.js";
import { SCOPE_LOCATION } from "@/lib/record-options.js";

/** Radix rejects an empty item value, so these stand in for choices that aren't one. */
const NOT_SET = "__not_set__";
const TYPE_AN_ID = "__type_an_id__";

interface ControlProps {
  field: FormField;
  id: string;
  onChange: (value: string) => void;
  value: string;
}

const ChoiceControl = ({
  field: { isRequired },
  id,
  onChange,
  onTypeAnId,
  options,
  value,
}: ControlProps & {
  onTypeAnId?: () => void;
  options: RecordOption[];
}): React.JSX.Element => {
  const handleChange = (next: string): void => {
    if (next === TYPE_AN_ID) {
      onTypeAnId?.();
      return;
    }
    onChange(next === NOT_SET ? "" : next);
  };
  return (
    <Select
      onValueChange={handleChange}
      value={value || (isRequired ? "" : NOT_SET)}
    >
      <SelectTrigger className="text-left" id={id}>
        <SelectValue placeholder="Choose one" />
      </SelectTrigger>
      <SelectContent>
        {isRequired ? null : <SelectItem value={NOT_SET}>Not set</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
            {option.label === option.value ? null : (
              <span className="text-muted-foreground ml-2 hidden font-mono text-xs sm:inline">
                {option.value}
              </span>
            )}
          </SelectItem>
        ))}
        {onTypeAnId ? (
          <SelectItem value={TYPE_AN_ID}>Type an id</SelectItem>
        ) : null}
      </SelectContent>
    </Select>
  );
};

const ChoicesControl = ({
  field: { choices },
  id,
  onChange,
  value,
}: ControlProps): React.JSX.Element => {
  const Icon = useIcon();
  const selected = value ? (JSON.parse(value) as string[]) : [];
  const toggle = (choice: string, isSelected: boolean): void => {
    const next = choices.filter((candidate) =>
      candidate === choice ? isSelected : selected.includes(candidate)
    );
    onChange(next.length > 0 ? JSON.stringify(next) : "");
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="w-full justify-between font-normal"
          id={id}
          type="button"
          variant="outline"
        >
          <span className="truncate">{selected.join(", ") || "Choose"}</span>
          <Icon name="chevron-down" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
        {choices.map((choice) => (
          <DropdownMenuCheckboxItem
            checked={selected.includes(choice)}
            key={choice}
            onCheckedChange={(isSelected) => toggle(choice, isSelected)}
            // Stays open so several can be chosen in one go.
            onSelect={(event) => event.preventDefault()}
          >
            {choice}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const TypedControl = ({
  field: { example, kind, schema },
  id,
  onChange,
  value,
}: ControlProps): React.JSX.Element =>
  kind === "json" ? (
    <Textarea
      className="min-h-28 font-mono text-xs leading-5"
      id={id}
      onChange={(event) => onChange(event.target.value)}
      placeholder={example}
      spellCheck={false}
      value={value}
    />
  ) : (
    <Input
      autoComplete="off"
      id={id}
      max={schema.maximum}
      min={schema.minimum}
      onChange={(event) => onChange(event.target.value)}
      placeholder={example}
      spellCheck={false}
      type={kind === "number" ? "number" : "text"}
      value={value}
    />
  );

const FieldControl = ({
  options,
  ...props
}: ControlProps & { options: RecordOption[] }): React.JSX.Element => {
  const [isTyping, setIsTyping] = useState(false);
  const { choices, kind } = props.field;
  if (kind === "choices") {
    return <ChoicesControl {...props} />;
  }
  if (kind === "choice") {
    return (
      <ChoiceControl
        {...props}
        options={choices.map((choice) => ({ label: choice, value: choice }))}
      />
    );
  }
  if (options.length > 0 && !isTyping) {
    return (
      <ChoiceControl
        {...props}
        onTypeAnId={() => setIsTyping(true)}
        options={options}
      />
    );
  }
  return <TypedControl {...props} />;
};

const hintFor = ({ isRequired, location }: FormField): string => {
  if (location === SCOPE_LOCATION) {
    return "narrows the choices below, not sent";
  }
  return isRequired ? `${location}, required` : location;
};

/** A labelled control for one value of a request: a dropdown wherever the choices are known. */
export const RequestFieldControl = (
  props: Omit<ControlProps, "id"> & { options: RecordOption[] }
): React.JSX.Element => {
  const { field } = props;
  const id = `request-${field.key}`;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label className="flex items-center gap-2" htmlFor={id}>
        <span className="font-mono">{field.name}</span>
        <span className="text-muted-foreground text-xs font-normal">
          {hintFor(field)}
        </span>
      </Label>
      <FieldControl {...props} id={id} />
    </div>
  );
};
