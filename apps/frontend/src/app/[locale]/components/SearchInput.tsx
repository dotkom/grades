import { cn, InputGroup, TextField } from "@heroui/react"
import { IconSearch } from "@tabler/icons-react"
import type { ComponentProps } from "react"
import { SearchFieldSize, searchFieldSizeClassNames } from "./search-field-size"

type SearchInputProps = Omit<ComponentProps<"input">, "size"> & {
  size?: SearchFieldSize
}

export const SearchInput = ({
  className,
  size = SearchFieldSize.sm,
  "aria-label": ariaLabel,
  placeholder,
  ref,
  ...props
}: SearchInputProps) => {
  const sizeClassNames = searchFieldSizeClassNames[size]

  return (
    <TextField aria-label={ariaLabel ?? placeholder ?? "Search"} className={cn("min-w-0", className)} fullWidth>
      <InputGroup className={cn(sizeClassNames.group, "min-w-0 overflow-hidden")} fullWidth>
        <InputGroup.Prefix className="border-e-0!">
          <IconSearch className="size-4 shrink-0" aria-hidden />
        </InputGroup.Prefix>
        <InputGroup.Input
          ref={ref}
          className={cn("h-full min-h-0 min-w-0 overflow-hidden text-ellipsis", sizeClassNames.input)}
          placeholder={placeholder}
          {...props}
        />
      </InputGroup>
    </TextField>
  )
}
