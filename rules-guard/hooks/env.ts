import { block, clip } from './block'
import { optionValue, program, words } from './shell'

export type EnvIo = {
  vpnUp: () => Promise<boolean>
  kubeContext: () => Promise<string | undefined>
}

export type EnvRules = { prodPattern: RegExp }

const KUBECTL_VALUE_FLAGS = new Set([
  '--context', '--cluster', '--kubeconfig', '--namespace', '-n', '--user', '-s', '--server', '-o', '--output',
  '-l', '--selector', '-c', '--container', '-f', '--filename', '--token', '--as', '--request-timeout', '-p',
  '--sort-by', '--field-selector', '--tail', '--since', '--template',
])

const KUBECTL_LOCAL = new Set(['config', 'version', 'help', 'completion', 'plugin', 'kustomize'])

const AWS_VALUE_FLAGS = new Set([
  '--profile', '--region', '--output', '--query', '--endpoint-url', '--cli-read-timeout', '--cli-connect-timeout', '--color',
])

const AWS_LOCAL = new Set(['sso', 'configure', 'help'])

function prodBlock(command: string, why: string): string {
  return block({
    rule: 'prod-access',
    category: 'use-instead',
    problem: `this would reach production (${why}); direct kubectl/AWS access to prod is not allowed.`,
    where: clip(command),
    fix: 'use read-only dashboards or logs instead. Do not retry another way.',
    ask: 'for anything those cannot show.',
  })
}

function vpnBlock(command: string): string {
  return block({
    rule: 'vpn-down',
    category: 'env-setup',
    problem: 'the VPN check failed, so the cluster is unreachable.',
    where: clip(command),
    fix: 'do not start the VPN yourself; retry once the user says it is up.',
    ask: 'to connect the VPN in their own terminal.',
  })
}

function subcommand(args: readonly string[], valueFlags: ReadonlySet<string>): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ''
    if (valueFlags.has(arg)) {
      i++
      continue
    }
    if (!arg.startsWith('-')) return arg
  }
  return undefined
}

function assigned(tokens: readonly string[], name: string): string | undefined {
  const prefix = `${name}=`
  const found = tokens.find(token => token.startsWith(prefix))
  return found === undefined ? undefined : found.slice(prefix.length)
}

export async function envVerdict(segments: readonly string[][], io: EnvIo, env: EnvRules): Promise<string | undefined> {
  const PROD = env.prodPattern
  let exportedProfile: string | undefined
  for (const tokens of segments) {
    if (tokens[0] === 'export') {
      exportedProfile = assigned(tokens.slice(1), 'AWS_PROFILE') ?? exportedProfile
      continue
    }
    const parts = words(tokens)
    const name = program(parts[0])
    if (name !== 'kubectl' && name !== 'aws') continue
    const args = parts.slice(1)
    const command = tokens.join(' ')
    const profile = assigned(tokens.slice(0, tokens.length - parts.length), 'AWS_PROFILE') ?? exportedProfile
    if (profile !== undefined && PROD.test(profile)) return prodBlock(command, `AWS profile ${profile}`)
    if (name === 'kubectl') {
      if (KUBECTL_LOCAL.has(subcommand(args, KUBECTL_VALUE_FLAGS) ?? 'help')) continue
      const context = optionValue(args, ['--context', '--cluster'])
      if (context !== undefined && PROD.test(context)) return prodBlock(command, `context ${context}`)
      if (context === undefined) {
        const current = await io.kubeContext()
        if (current !== undefined && PROD.test(current)) return prodBlock(command, `current kube context ${current}`)
      }
      if (!(await io.vpnUp())) return vpnBlock(command)
      continue
    }
    const service = subcommand(args, AWS_VALUE_FLAGS) ?? 'help'
    if (args.includes('--version') || AWS_LOCAL.has(service) || args.includes('get-caller-identity')) continue
    const named = optionValue(args, ['--profile'])
    if (named !== undefined && PROD.test(named)) return prodBlock(command, `AWS profile ${named}`)
    const cluster = service === 'eks' ? optionValue(args, ['--name', '--cluster-name']) : undefined
    if (cluster !== undefined && PROD.test(cluster)) return prodBlock(command, `cluster ${cluster}`)
    if (args.some(arg => /^arn:aws:eks:/.test(arg) && PROD.test(arg))) return prodBlock(command, 'a prod EKS cluster')
  }
  return undefined
}
