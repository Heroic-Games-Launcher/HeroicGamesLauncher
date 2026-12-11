interface GetTokenCommand {
  subcommand: 'get-token'
  '--bearer'?: true
  '--json'?: true
}

export default GetTokenCommand
