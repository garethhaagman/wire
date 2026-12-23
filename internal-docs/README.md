# Internal docs

Notes for people working on Wire itself. The docs site does not publish this folder: it only reads [documentation/](../documentation/), which is written for external developers.

Put a page here when it describes how Wire is built (file paths, packages, lint rules, infrastructure) or covers internal planning (go-to-market, pricing, roadmap, security review). Keep the public contract in `documentation/`, and link from here to it rather than copying it.

| Folder                                         | Contents                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| [api/](./api/)                                 | How `apps/api` implements the API conventions, permissions, errors and observability |
| [data-model/](./data-model/scaling.md)         | How messages are stored and fanned out, and what changes as load grows               |
| [stack/](./stack/)                             | Monorepo layout, Pulumi infrastructure, event pipeline and worker internals          |
| [ui/](./ui/)                                   | The web app's UI stack and how config becomes pixels                                 |
| [product/](./product/)                         | Implementation roadmap                                                               |
| [gtm/](./gtm/README.md)                        | Go-to-market strategy, ICP, channels, competitive landscape                          |
| [pricing/](./pricing/README.md)                | Packaging, metering and billing                                                      |
| [security-compliance/](./security-compliance/) | Threat model and compliance roadmap                                                  |
