import 'package:flutter/material.dart';
import '../../widgets/surface_card.dart';

class IpoScreen extends StatelessWidget {
  const IpoScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('IPO / FPO / Right Share Calendar', style: TextStyle(fontWeight: FontWeight.w600)),
              SizedBox(height: 6),
              Text(
                'Check allotments through authorized CDSC portals. Never share MeroShare passwords.',
                style: TextStyle(color: Color(0xFF94A3B8), fontSize: 12),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
