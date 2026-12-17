# Publish ThinkStep on the existing project

The owner approved the existing GitHub repository `apurvrai001-tech/thinkstep` and Vercel project `thinkstep` in `apurvrai001-techs-projects`. The production branch is `main` and the public domain is `thinkstep-nine.vercel.app`. Git is linked, and this project’s automatic Git deployments are disabled. Stage a production deployment with `--skip-domain`, verify it, then explicitly promote it.

The accepted portfolio snapshot is applied on top of the competition commit. Preserve `a8fc04ca1c7e86746b1f4629d81adc8bbbcdc20c` at `backup/competition-a8fc04c`. The production rollback target recorded before the update is `dpl_CWYbF1Xv4RMKFnauj3KYLkmpBnH4`. The compatible release commit is the target of tag `v1.0.0` in the existing GitHub repository.

The hosted Mock Demo uses the existing production run-state secret to sign short-lived submission histories across function instances. Visitors launch it without credentials. The moderator policy remains deterministic and live generation remains gated.

## v1.0.1 rollback

The v1.0.0 Git tag resolves to `3b383615ea8c1805804dd825d4db0ae50bc3b1f5`. Its production deployment is `dpl_7TCbYSTC8fGLnrjtQy4wNpMSrt7N`. Preserve this deployment when releasing v1.0.1. An owner-authorized rollback can use the following command.

```sh
vercel rollback dpl_7TCbYSTC8fGLnrjtQy4wNpMSrt7N --scope apurvrai001-techs-projects --yes
```

The push to main triggered a Git deployment for v1.0.0 despite the earlier project setting that reported automatic Git deployments disabled. Verify the Git SHA and public alias on the resulting deployment before reporting release success.
