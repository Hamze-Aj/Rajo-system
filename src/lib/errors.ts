interface ErrorLike {
  message?: string;
  code?: string;
  details?: string;
}

export function toFriendlyError(error: unknown): string {
  if (!error) return "Something went wrong. Please try again.";
  if (typeof error === "string") return error;

  const err = error as ErrorLike;
  const msg = err.message ?? "";

  if (msg.includes("Invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }
  if (msg.includes("Email not confirmed")) {
    return "Your email address is not confirmed yet. Please contact an administrator.";
  }
  if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
    return "Could not reach the server. Please check your internet connection and try again.";
  }
  if (err.code === "42501" || msg.toLowerCase().includes("permission denied")) {
    return "You do not have permission to perform this action.";
  }
  if (err.code === "23505") {
    return "A matching record already exists.";
  }
  if (msg.length > 0) {
    return msg;
  }

  return "An unexpected error occurred. Please try again.";
}
