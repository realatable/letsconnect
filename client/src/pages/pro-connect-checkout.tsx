import { useEffect, useState } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Crown } from 'lucide-react';
import { Link } from 'wouter';

export default function ProConnectCheckout() {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const initiateCheckout = async () => {
      setIsRedirecting(true);
      try {
        console.log('Creating Pro Connect checkout session...');
        const response = await apiRequest("POST", "/api/subscription/pro-connect", {});
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error('API error response:', errorText);
          throw new Error(`API returned ${response.status}: ${errorText}`);
        }
        
        const data = await response.json();
        console.log('Checkout session response:', data);
        
        if (data.checkoutUrl) {
          console.log('Opening Stripe Checkout in new tab:', data.checkoutUrl);
          // Open Stripe Checkout in a new tab for better display
          const checkoutWindow = window.open(data.checkoutUrl, '_blank');
          
          if (!checkoutWindow) {
            // Popup blocked - show message and provide manual link
            toast({
              title: "Pop-up Blocked",
              description: "Please allow pop-ups and try again, or click the link below.",
              variant: "default",
            });
            setIsRedirecting(false);
          } else {
            // Successfully opened - redirect back to billing
            setTimeout(() => {
              window.location.href = '/billing';
            }, 1000);
          }
        } else {
          console.error('No checkout URL in response:', data);
          throw new Error('No checkout URL received');
        }
      } catch (error) {
        console.error('Checkout initiation error:', error);
        setIsRedirecting(false);
        toast({
          title: "Setup Failed",
          description: error instanceof Error ? error.message : "Unable to start Pro Connect checkout. Please try again.",
          variant: "destructive"
        });
      }
    };

    initiateCheckout();
  }, [toast]);

  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center p-4">
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5" />
            {isRedirecting ? 'Redirecting to checkout...' : 'Pro Connect'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"></div>
          </div>
          <p className="text-center text-muted-foreground">
            {isRedirecting 
              ? 'Taking you to secure payment...' 
              : 'Setting up your checkout...'}
          </p>
          {!isRedirecting && (
            <Link href="/billing">
              <Button variant="outline" className="w-full" data-testid="button-back">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Billing
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
