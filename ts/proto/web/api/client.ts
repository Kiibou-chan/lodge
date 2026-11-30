class ApiError extends Error {}

// One operation of the server's API; every operation is a POST with a JSON body.
export async function call<T>(operation: string, body: object = {}): Promise<T> {
  const response = await fetch(`/api/v1/${operation}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer = (await response.json()) as { result?: T; error?: { message?: string } };
  if (!response.ok || answer.error)
    throw new ApiError(answer.error?.message ?? "The server gave no reason.");
  return answer.result as T;
}
