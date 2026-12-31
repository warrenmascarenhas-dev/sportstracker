"use client";

export function CloseButton() {
  return (
    // formNoValidate: closing doesn't need a note.
    <button className="btn btn-primary flex-1" name="intent" value="close" formNoValidate
      onClick={(e) => { if (!confirm("Submit and close this game? The stats go to the roster.")) e.preventDefault(); }}>
      Submit and close
    </button>
  );
}
