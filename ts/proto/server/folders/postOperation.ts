function refusal(status: number, message: string): Response {
  return Response.json({ error: { message } }, { status });
}

export async function postOperation(
  request: Request,
  origins: readonly string[],
  operation: string,
  dispatch: (operation: string, body: Record<string, unknown>) => Promise<Response>,
): Promise<Response> {
  const from = request.headers.get("origin");
  if (from !== null && !origins.includes(from))
    return refusal(403, "This request must come from the prototype's own origin.");
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (mediaType !== "application/json")
    return refusal(415, "This request must have a JSON content type.");
  try {
    const body: unknown = await request.json();
    if (body === null || typeof body !== "object" || Array.isArray(body))
      return refusal(400, "The request body must be a JSON object.");
    return await dispatch(operation, body as Record<string, unknown>);
  } catch (error) {
    return refusal(400, error instanceof Error ? error.message : String(error));
  }
}
