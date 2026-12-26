import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

export function accessVerifier(env: NodeJS.ProcessEnv, keys?: JWTVerifyGetKey) {
  const team = env.MCP_ACCESS_TEAM
  const audience = env.MCP_ACCESS_AUD
  if (team === undefined && audience === undefined) return
  if (
    !team ||
    !/^[a-z0-9-]+$/.test(team) ||
    !audience?.trim() ||
    env.MCP_TOKEN !== undefined
  )
    throw Error('Configure one complete HTTP authentication mode')
  const issuer = 'https://' + team + '.cloudflareaccess.com'
  const jwks =
    keys ?? createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'))
  return async (token: string) => {
    await jwtVerify(token, jwks, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub'],
    })
  }
}
