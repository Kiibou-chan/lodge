// The handlers of a drawn element that acts as a button: a click, or Enter or Space while it has
// the focus. The element itself carries `role` and `tabIndex`.
export const press = (onPress: () => void) => ({
  onClick: onPress,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onPress();
  },
});
