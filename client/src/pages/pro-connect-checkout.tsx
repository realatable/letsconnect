import { useEffect } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ProConnectCheckout() {
  const { toast } = useToast();

  useEffect(() => {
    // Create checkout session and redirect to Stripe
    apiRequest("POST", "/api/subscription/pro-connect", {})
      .then((res) => res.json())
      .then((data) => {
        if (data.url) {
          // Redirect to Stripe Checkout
          window.location.href = data.url;
        } else if (data.error) {
          toast({
            title: "Checkout Failed",
            description: data.error,
            variant: "destructive"
          });
        } else {
          toast({
            title: "Setup Issue",
            description: "Couldn't start checkout. Please try again.",
            variant: "destructive"
          });
        }
      })
      .catch((error) => {
        console.error('Checkout session error:', error);
        toast({
          title: "Checkout Failed",
          description: "Unable to start checkout. Please try again.",
          variant: "destructive"
        });
      });
  }, [toast]);

  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center p-4">
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Redirecting to Checkout...</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"></div>
          </div>
          <p className="text-center text-muted-foreground">
            Taking you to Stripe's secure checkout page...
          </p>
          <Link href="/billing" className="block">
            <Button variant="outline" className="w-full">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Cancel
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
