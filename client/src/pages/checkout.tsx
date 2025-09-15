import { useStripe, Elements, PaymentElement, useElements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useEffect, useState } from 'react';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, CreditCard } from 'lucide-react';
import { Link, useLocation } from 'wouter';

// Make sure to call `loadStripe` outside of a component's render to avoid
// recreating the `Stripe` object on every render.
if (!import.meta.env.VITE_STRIPE_PUBLIC_KEY) {
  throw new Error('Missing required Stripe key: VITE_STRIPE_PUBLIC_KEY');
}
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

const CheckoutForm = ({ packInfo }: { packInfo: any }) => {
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

    console.log('Starting payment confirmation...');
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/billing?success=true`,
      },
      redirect: 'if_required'  // Handle success without redirect
    });
    
    console.log('Payment confirmation result:', { error, paymentIntent });

    if (error) {
      toast({
        title: "Payment Failed",
        description: error.message,
        variant: "destructive",
      });
    } else if (paymentIntent && paymentIntent.status === 'succeeded') {
      console.log('Payment succeeded! Processing webhook simulation...', paymentIntent);
      console.log('Payment intent metadata:', (paymentIntent as any).metadata);
      // Payment succeeded - simulate webhook processing for development
      try {
        const webhookResponse = await fetch('/stripe/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include', // CRITICAL: Include session cookie for webhook simulation
          body: JSON.stringify({
            type: 'payment_intent.succeeded',
            data: {
              object: paymentIntent
            }
          })
        });
        
        console.log('Webhook simulation response:', webhookResponse.status, await webhookResponse.text());
        
        toast({
          title: "Payment Successful",
          description: "Credits have been added to your account!",
        });
        
        // Give a small delay for webhook processing then redirect
        setTimeout(() => {
          setLocation('/billing');
        }, 1000);
      } catch (webhookError) {
        console.error('Webhook simulation error:', webhookError);
        toast({
          title: "Payment Successful",
          description: "Payment completed! Please refresh to see updated credits.",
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
          <CreditCard className="h-5 w-5" />
          Complete Payment
        </CardTitle>
        <div className="text-sm text-muted-foreground">
          {packInfo.name} - {packInfo.scans} scans for ${packInfo.price.toFixed(2)}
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
              },
              paymentMethodOrder: ['card', 'apple_pay', 'google_pay']
            }} 
          />
          <div className="flex gap-3">
            <Link href="/billing">
              <Button variant="outline" className="flex-1">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
            <Button 
              type="submit" 
              disabled={!stripe || isLoading}
              className="flex-1"
            >
              {isLoading ? 'Processing...' : `Pay $${packInfo.price.toFixed(2)}`}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default function Checkout() {
  const [clientSecret, setClientSecret] = useState("");
  const [packInfo, setPackInfo] = useState<any>(null);
  const { toast } = useToast();

  useEffect(() => {
    // Get pack info from URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const pack = urlParams.get('pack');
    const autoReload = urlParams.get('autoReload') === 'true';

    if (!pack) {
      toast({
        title: "No pack selected",
        description: "Please select a credit pack to purchase",
        variant: "destructive"
      });
      return;
    }

    // Create PaymentIntent as soon as the page loads
    apiRequest("POST", "/api/create-payment-intent", { 
      packId: pack,
      autoReload: autoReload
    })
      .then((res) => res.json())
      .then((data) => {
        setClientSecret(data.clientSecret);
        setPackInfo(data.packInfo);
      })
      .catch((error) => {
        console.error('Payment intent error:', error);
        toast({
          title: "Payment Setup Failed",
          description: "Unable to initialize payment. Please try again.",
          variant: "destructive"
        });
      });
  }, [toast]);

  if (!clientSecret || !packInfo) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
          <p>Setting up payment...</p>
        </div>
      </div>
    );
  }

  // Make SURE to wrap the form in <Elements> which provides the stripe context.
  const options = {
    clientSecret,
    appearance: {
      theme: 'stripe' as const,
    }
  };

  return (
    <div className="min-h-screen bg-secondary p-4 flex items-center justify-center">
      <Elements stripe={stripePromise} options={options}>
        <CheckoutForm packInfo={packInfo} />
      </Elements>
    </div>
  );
}