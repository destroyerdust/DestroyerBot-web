/**
 * Calls an endpoint of the dashboard
 *
 * @param {string} path - Address of the endpoint
 * @param {Object} [body] - Sent as JSON with POST. Without it, the request is a GET
 * @returns {Promise<Object>} The response
 * @throws {Error} With a message that can be shown to the user, and the `status` if there was one
 */
export const callApi = async (path, body) => {
  let response
  let data
  try {
    response = await fetch(path, {
      credentials: 'include',
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
    data = await response.json()
  } catch (err) {
    console.error(`Error calling ${path}:`, err)
  }
  if (response?.ok && data) return data
  // These explain what to do. Other errors are not meant for users
  const explained = [400, 404, 409, 429, 502, 503].includes(response?.status)
  const error = new Error((explained && data?.error) || 'Something went wrong. Try again later.')
  throw Object.assign(error, { status: response?.status })
}
