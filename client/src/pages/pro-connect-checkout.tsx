import { useStripe, Elements, PaymentElement, useElements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useEffect, useState } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Crown } from 'lucide-react';
import { Link, useLocation } from 'wouter';

if (!import.meta.env.VITE_STRIPE_PUBLIC_KEY) {
  throw new Error('Missing required Stripe key: VITE_STRIPE_PUBLIC_KEY');
}
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

const ProConnectCheckoutForm = ({ subscriptionInfo }: { subscriptionInfo: any }) => {
  const stripe = useStripe();
  const elements = useElements();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      return;
    }

    setIsLoading(true);

    console.log('Starting Pro Connect subscription payment confirmation...');
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/billing?success=true`,
      },
      redirect: 'if_required'
    });
    
    console.log('Payment confirmation result:', { error, paymentIntent });

    if (error) {
      toast({
        title: "Payment Failed",
        description: error.message,
        variant: "destructive",
      });
    } else if (paymentIntent && paymentIntent.status === 'succeeded') {
      console.log('Pro Connect payment succeeded! Processing webhook simulation...', paymentIntent);
      
      try {
        const webhookResponse = await api('/stripe/webhook', {
          method: 'POST',
          credentials: 'include',
          body: JSON.stringify({
            type: 'payment_intent.succeeded',
            data: {
              object: paymentIntent
            }
          })
        });
        
        console.log('Webhook simulation response:', webhookResponse.status);
        
        toast({
          title: "Pro Connect Activated! 🎉",
          description: "Your subscription is now active with unlimited scans!",
        });
        
        setTimeout(() => {
          setLocation('/billing');
        }, 1000);
      } catch (webhookError) {
        console.error('Webhook simulation error:', webhookError);
        toast({
          title: "Payment Successful",
          description: "Payment completed! Please refresh to see your Pro Connect subscription.",
        });
        setLocation('/billing');
      }
    } else {
      console.log('Payment intent status:', paymentIntent?.status);
      console.error('Unexpected payment result - no error but payment not succeeded');
    }

    setIsLoading(false);
  };

  return (
    <Card className="max-w-lg mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Crown className="h-5 w-5" />
          Complete Payment
        </CardTitle>
        <div className="text-sm text-muted-foreground">
          {subscriptionInfo.name} - {subscriptionInfo.description} for ${subscriptionInfo.price.toFixed(2)}/month
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <PaymentElement 
            options={{
              layout: "tabs",
              wallets: {
                applePay: 'auto',
                googlePay: 'auto'
              }
            }} 
          />
          <div className="flex gap-3">
            <Link href="/billing">
              <Button variant="outline" className="flex-1" data-testid="button-cancel">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
            <Button 
              type="submit" 
              disabled={!stripe || isLoading}
              className="flex-1"
              data-testid="button-pay"
            >
              {isLoading ? 'Processing...' : `Pay $${subscriptionInfo.price.toFixed(2)}`}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default function ProConnectCheckout() {
  const [clientSecret, setClientSecret] = useState("");
  const [subscriptionInfo, setSubscriptionInfo] = useState<any>(null);
  const { toast } = useToast();

  useEffect(() => {
    // Create subscription as soon as the page loads
    apiRequest("POST", "/api/subscription/pro-connect", {})
      .then((res) => res.json())
      .then((data) => {
        setClientSecret(data.clientSecret);
        setSubscriptionInfo(data.subscriptionInfo);
      })
      .catch((error) => {
        console.error('Subscription creation error:', error);
        toast({
          title: "Setup Failed",
          description: "Unable to initialize Pro Connect subscription. Please try again.",
          variant: "destructive"
        });
      });
  }, [toast]);

  const options = {
    clientSecret,
  };

  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center p-4">
      {clientSecret && subscriptionInfo ? (
        <Elements options={options} stripe={stripePromise}>
          <ProConnectCheckoutForm subscriptionInfo={subscriptionInfo} />
        </Elements>
      ) : (
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Setting up Pro Connect...</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-center">
              <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"></div>
            </div>
            <p className="text-center text-muted-foreground">
              Preparing your subscription checkout...
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
