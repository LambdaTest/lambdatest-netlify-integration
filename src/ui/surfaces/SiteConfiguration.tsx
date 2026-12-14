import {
  Alert,
  Card,
  CardLoader,
  CardTitle,
  Form,
  FormField,
  FormFieldSecret,
  Link,
  SiteConfigurationSurface,
} from "@netlify/sdk/ui/react/components";
import { useState } from "react";
import { z } from "zod";
import { trpc } from "../trpc.js";

const schema = z.object({
  username: z.string().trim().min(1, "Enter your username"),
  accessKey: z.string().trim().min(1, "Enter your access key"),
  project: z.string().trim().min(1, "Enter your SmartUI project name"),
});

type Saved = { secret: boolean } | null;

export const SiteConfiguration = () => {
  const utils = trpc.useUtils();
  const config = trpc.siteConfig.get.useQuery();
  const save = trpc.siteConfig.save.useMutation({
    onSuccess: () => utils.siteConfig.get.invalidate(),
  });
  const [saved, setSaved] = useState<Saved>(null);

  if (config.isLoading) {
    return (
      <SiteConfigurationSurface>
        <CardLoader />
      </SiteConfigurationSurface>
    );
  }

  return (
    <SiteConfigurationSurface>
      <Card>
        <CardTitle>TestMu AI SmartUI</CardTitle>
        <p>
          Captures screenshots of your site's HTML pages before and after each deploy and
          sends them to SmartUI for visual comparison.
        </p>
        <p>
          Find your username and access key in your{" "}
          <Link href="https://accounts.lambdatest.com/security" external>
            account settings
          </Link>
          . No account yet?{" "}
          <Link href="https://accounts.lambdatest.com/register" external>
            Sign up for free
          </Link>
          .
        </p>
      </Card>

      <Card>
        <CardTitle>Configuration</CardTitle>

        {config.error && (
          <Alert type="error">Could not load the saved settings: {config.error.message}</Alert>
        )}

        {config.data?.configured && !saved && (
          <Alert type="success">
            Configured. Screenshots run on this site's next deploy.
          </Alert>
        )}

        {saved && (
          <Alert type={saved.secret ? "success" : "warn"}>
            {saved.secret
              ? "Saved. Screenshots run on this site's next deploy."
              : "Saved, but Netlify did not accept the access key as a secret value, so it is stored as a normal environment variable."}
          </Alert>
        )}

        {save.error && <Alert type="error">{save.error.message}</Alert>}

        <Form
          schema={schema}
          defaultValues={{
            username: config.data?.username ?? "",
            accessKey: "",
            project: config.data?.project ?? "",
          }}
          onSubmit={async (values) => {
            setSaved(null);
            const result = await save.mutateAsync(values);
            setSaved(result);
          }}
        >
          <FormField name="username" label="Username" required />
          <FormFieldSecret
            name="accessKey"
            label="Access key"
            required
            helpText={
              config.data?.hasAccessKey
                ? "An access key is saved. Enter it again to save changes."
                : "Stored as a secret environment variable on this site."
            }
          />
          <FormField
            name="project"
            label="SmartUI project name"
            required
            helpText="Screenshots are uploaded to this SmartUI project."
          />
        </Form>
      </Card>

      <Card>
        <p>
          Need help? Read the{" "}
          <Link href="https://www.testmuai.com/support/docs/netlify-integration-with-testmu/" external>
            setup guide
          </Link>
          .
        </p>
      </Card>
    </SiteConfigurationSurface>
  );
};
