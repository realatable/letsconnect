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

const SetupForm = () => {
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

    const { error } = await stripe.confirmSetup({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/billing?setup=success`,
      },
    });

    if (error) {
      toast({
        title: "Setup Failed",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Payment Method Added",
        description: "Your payment method has been saved for auto-reload!",
      });
      setLocation('/billing');
    }

    setIsLoading(false);
  };

  return (
    <Card className="max-w-lg mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5" />
          Set Up Payment Method
        </CardTitle>
        <div className="text-sm text-muted-foreground">
          Add a payment method to enable auto-reload functionality. No charges will be made until auto-reload is triggered.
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
              {isLoading ? 'Setting up...' : 'Add Payment Method'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default function SetupPayment() {
  const [clientSecret, setClientSecret] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    // Create SetupIntent for saving payment method
    apiRequest("POST", "/api/create-setup-intent", {})
      .then((res) => res.json())
      .then((data) => {
        setClientSecret(data.clientSecret);
      })
      .catch((error) => {
        console.error('Setup intent error:', error);
        toast({
          title: "Setup Failed",
          description: "Unable to initialize payment method setup. Please try again.",
          variant: "destructive"
        });
      });
  }, [toast]);

  if (!clientSecret) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
          <p>Setting up payment method...</p>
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
        <SetupForm />
      </Elements>
    </div>
  );
}