import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function NotFoundPage() {
  const { t } = useTranslation();
  useDocumentTitle([t("general.page_not_found")]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-16">
      <Card className="w-full text-center">
        <CardHeader>
          <CardTitle className="text-xl">
            {t("general.page_not_found")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/torrents">{t("routes.torrents")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
